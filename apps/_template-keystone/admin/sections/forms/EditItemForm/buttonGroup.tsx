import React from "react";

import { DeleteTemplate } from "@/admin/sections/overlays/Modals/templates";
import { Button } from "@md-code/components/button";
import { ColumnsContainer } from "@md-code/components/containers";
import type { IModalButton } from "@md-code/components/modals";

interface TButtonGroupProps {
  listName: string;
  isPristine: boolean;
  onUpdate: () => void;
  onReset: () => void;
  onDelete: () => void;
  buttons?: IModalButton[];
  GlobalVars?: { ModalData: unknown };
}
const ButtonGroup = ({
  listName,
  isPristine,
  buttons,
  onUpdate,
  onReset,
  onDelete,
  GlobalVars
}: TButtonGroupProps) => {
  const handleOnDelete = () => {
    onDelete?.();
    if (GlobalVars) {
      GlobalVars.ModalData = null;
    }
  };

  return (
    <ColumnsContainer>
      {!buttons && (
        <>
          <div>
            <Button
              type='submit'
              disabled={isPristine}
              onClick={() => onUpdate()}
            >
              Save changes
            </Button>
          </div>
          <ColumnsContainer>
            {isPristine ? (
              <Button
                disabled={true}
                onClick={() => onUpdate()}
              >
                No changes
              </Button>
            ) : (
              <Button onClick={() => onReset()}>
                Reset changes
              </Button>
            )}

            <Button
              type='button'
              tone='negative'
              onClick={() => {
                if (GlobalVars) {
                  GlobalVars.ModalData = {
                    content: (
                      <DeleteTemplate
                        item={listName}
                        onCancel={() => GlobalVars.ModalData = null}
                        onDelete={handleOnDelete}
                      />
                    ),
                  };
                }
              }}
            >
              Delete
            </Button>
          </ColumnsContainer>
        </>
      )}

      {/* Render buttons passed from actions */}
      {buttons?.map((button) => {
        if (button.name === "submit") {
          return button.view?.(onUpdate, isPristine);
        }
        if (button.name === "delete") {
          return button.view?.(onDelete);
        }
        if (button.name === "reset") {
          return button.view?.(onDelete, isPristine);
        }
        return button.view?.();
      })}
    </ColumnsContainer>
  );
};

export { ButtonGroup };
